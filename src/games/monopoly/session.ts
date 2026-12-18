/*
 * Monopoly campaign session: level selection, saved progress, best scores,
 * cheats and the auto-step clock around the pure state machine in logic.ts.
 * No Phaser, no DOM.
 *
 * Progress uses the gamespace.v2 namespace; the legacy monopolyCampaignV1
 * key is intentionally ignored.
 */
import {
  type MonopolyAction,
  type MonopolyState,
  type Tile,
  DIFFS,
  applyAction,
  autoStep,
  canBuild,
  createGame,
  denoms,
  groupIdx,
  netWorth,
} from "./logic";
import { CAMPAIGN_LEVELS, type MonopolyLevel, levelConfig, levelLabel } from "./levels";
import type { MonopolyOnlineBridge, OnlineMonopolyAction } from "./online";

const STORAGE_KEY = "gamespace.v2.monopoly";
const SCHEMA = 1;

export interface MonopolyResult {
  level: number;
  name: string;
  won: boolean;
  reason: string;
  netWorth: number;
  properties: number;
  houses: number;
  hotels: number;
  best: boolean;
  cheated: boolean;
  endless: boolean;
  campaignComplete: boolean;
}

export interface MonopolyEvents {
  onHud?: () => void;
  onResult?: (result: MonopolyResult) => void;
}

interface Progress {
  schema: number;
  unlocked: number;
  completed: number;
  selected: number;
  bestByLevel: Record<string, number>;
}

export class MonopolySession {
  levelIndex = 1;
  level: MonopolyLevel = levelConfig(1);
  state: MonopolyState;
  cheated = false;
  online: MonopolyOnlineBridge | null = null;

  private onlineResultSent = false;
  private progress: Progress;
  private resultSent = false;
  private practice = false;
  private readonly events: MonopolyEvents;

  constructor(events: MonopolyEvents = {}) {
    this.events = events;
    this.progress = loadProgress();
    // setup() emits no HUD/result events: the scene is not assigned yet.
    this.setup(Math.min(this.progress.selected, this.progress.unlocked));
    this.state = createGame(this.startOptions());
  }

  /* ------------------------------- read state ------------------------------ */

  get over(): boolean {
    return this.state.phase === "over";
  }

  get humanSeat(): number {
    return this.online?.seat ?? 0;
  }

  get humanTurn(): boolean {
    const seat = this.humanSeat;
    return this.state.turn === seat && this.state.players[seat]?.bankrupt !== true && !this.over;
  }

  get humanPlayer() {
    return this.state.players[this.humanSeat];
  }

  get needsAuto(): boolean {
    if (this.online && !this.online.isHost) return false;
    return this.state.auto !== null && !this.over;
  }

  get onlineMode(): boolean {
    return this.online !== null;
  }

  setOnline(bridge: MonopolyOnlineBridge): void {
    this.online = bridge;
    this.events.onHud?.();
  }

  startOnline(): void {
    if (!this.online?.isHost) return;
    const seats = Math.max(2, Math.min(4, this.online.playerCount));
    // Unique actor ids per seat; 2 means AI, so human seats use 0,1,3,4.
    const actors = [0, 1, 3, 4].slice(0, seats);
    this.state = createGame({
      seed: (Date.now() ^ 0x9e3779b9) >>> 0,
      difficulty: this.level.difficulty,
      playerCount: seats,
      seatActor: actors,
      names: this.online.names.slice(0, seats),
      levelNum: 1,
      levelName: `Room ${this.online.code}`,
      levelNote: "",
      objective: { type: "win", text: "Bankrupt all rivals" },
      turnLimit: 999,
      potStart: 0,
      startCash: 1500,
      aiCash: 1500,
    });
    this.onlineResultSent = false;
    this.online.publish(this.state);
    this.events.onHud?.();
  }

  applyOnlineAction(action: OnlineMonopolyAction, seat: number): void {
    if (!this.online?.isHost) return;
    if (action.type === "rematch") {
      if (this.over) this.startOnline();
      return;
    }
    if (action.type === "cheat") return;
    if (!Number.isInteger(seat) || seat < 0 || seat >= this.state.players.length) return;
    // seatActor is the engine's actor id for that seat (0, 1, 3 or 4 for humans).
    const actor = this.state.seatActor[seat] ?? seat;
    if (applyAction(this.state, action, actor)) this.afterChange();
  }

  applyPublishedState(state: MonopolyState): void {
    this.state = state;
    this.events.onHud?.();
    if (this.state.phase === "over" && !this.onlineResultSent) {
      this.onlineResultSent = true;
      this.events.onResult?.(this.onlineResult());
    } else if (this.state.phase !== "over") {
      this.onlineResultSent = false;
    }
  }

  destroyOnline(): void {
    this.online = null;
  }

  private onlineResult(): MonopolyResult {
    const seat = this.humanSeat;
    const won = this.state.winner === seat;
    const mine = this.state.tiles.filter((tile) => tile.owner === seat);
    return {
      level: 0,
      name: `Room ${this.online?.code ?? ""}`,
      won,
      reason: this.state.reason || (won ? "You win!" : "You lose."),
      netWorth: netWorth(this.state, seat),
      properties: mine.length,
      houses: mine.reduce((total, tile) => total + (tile.level < 5 ? tile.level : 0), 0),
      hotels: mine.filter((tile) => tile.level === 5).length,
      best: false,
      cheated: false,
      endless: false,
      campaignComplete: false,
    };
  }

  get wait(): number {
    return this.state.wait;
  }

  get levelLabel(): string {
    return levelLabel(this.levelIndex);
  }

  get best(): number {
    return this.progress.bestByLevel[String(this.levelIndex)] ?? 0;
  }

  get bestLabel(): string {
    return this.best > 0 ? `$${this.best}` : "\u2014";
  }

  get unlocked(): number {
    return this.progress.unlocked;
  }

  get objectiveLabel(): string {
    return this.level.objective.text;
  }

  get cityLabel(): string {
    return `city #${this.state.seed.toString(36)} \u00b7 ${DIFFS[this.state.difficulty].label}`;
  }

  get pendingTile(): Tile | null {
    const i = this.state.pending;
    return i === null ? null : (this.state.tiles[i] ?? null);
  }

  get canBuy(): boolean {
    const tile = this.pendingTile;
    const cash = this.humanPlayer?.cash ?? 0;
    return tile !== null && cash >= (tile.price ?? 0);
  }

  /* -------------------------------- lifecycle ------------------------------ */

  restart(): void {
    this.setup(this.levelIndex);
    this.state = createGame(this.startOptions());
    this.events.onHud?.();
  }

  next(): void {
    this.setup(this.levelIndex + 1);
    this.state = createGame(this.startOptions());
    this.events.onHud?.();
  }

  previous(): void {
    this.setup(Math.max(1, this.levelIndex - 1));
    this.state = createGame(this.startOptions());
    this.events.onHud?.();
  }

  /** Loads any level for practice; progress, best and unlocks are never saved. */
  cheatJump(index: number): void {
    if (this.online) return;
    this.setup(index, false);
    this.practice = true;
    this.cheated = true;
    this.state = createGame(this.startOptions());
    this.events.onHud?.();
  }

  selectLevel(index: number): void {
    const target = Math.max(1, Math.min(this.progress.unlocked, Math.floor(index) || 1));
    this.setup(target);
    this.state = createGame(this.startOptions());
    this.events.onHud?.();
  }

  resetProgress(): void {
    this.progress = freshProgress();
    saveProgress(this.progress);
    this.setup(1);
    this.state = createGame(this.startOptions());
    this.events.onHud?.();
  }

  /** Pause menu: wipes saved progress and starts the campaign over at level 1. */
  newGame(): void {
    if (this.online) return;
    this.resetProgress();
  }

  /** Monopoly bills for the human wallet, biggest denomination first. */
  walletCounts(): number[] {
    return denoms(this.humanPlayer?.cash ?? 0);
  }

  /* -------------------------------- gameplay ------------------------------- */

  /** Applies a human action. Returns true when the rules accepted it. */
  dispatchHuman(action: MonopolyAction): boolean {
    if (this.over) return false;
    if (this.online) {
      this.online.send(action);
      return true;
    }
    const ok = applyAction(this.state, action, 0);
    if (ok) {
      if (action.type === "cheat") this.cheated = true;
      this.afterChange();
    }
    return ok;
  }

  /** Runs the timed step queued by the state machine (dice, move, AI, settle). */
  runAuto(): boolean {
    if (this.over) return false;
    if (this.online && !this.online.isHost) return false;
    const ok = autoStep(this.state);
    if (ok) this.afterChange();
    return ok;
  }

  /** Advice for the Hint control. */
  hint(): string {
    const s = this.state;
    if (this.over) return "The game is over \u2014 check the result dialog.";
    if (s.phase === "card") return "Continue the drawn card (K).";
    if (s.phase === "buy") {
      const t = this.pendingTile;
      const cash = this.humanPlayer?.cash ?? 0;
      if (!t) return "Decide whether to buy.";
      if (cash < (t.price ?? 0)) return `Pass \u2014 you cannot afford ${t.name ?? "this deed"}.`;
      if (t.t === "prop" && t.g !== undefined) {
        const gi = groupIdx(s, t.g);
        const mine = gi.filter((i) => s.tiles[i]?.owner === this.humanSeat).length;
        if (mine === gi.length - 1) return `Buy ${t.name ?? "it"} \u2014 it completes your colour set!`;
      }
      return `Buy ${t.name ?? "it"} for $${t.price ?? 0}, or pass to keep cash.`;
    }
    if (!this.humanTurn) {
      return `${s.names[s.turn] ?? "Rival"} is thinking\u2026`;
    }
    const p = this.humanPlayer;
    if (!p) return "Wait for the match to start.";
    if (p.jail > 0) {
      if (p.free > 0) return "Use your Get-out-of-Jail card (J).";
      if (p.cash >= 50) return "Pay the $50 fine (J) or roll for doubles.";
      return "Roll for doubles \u2014 you cannot afford the fine.";
    }
    if (s.phase === "roll") {
      if (s.curDbl) return "Doubles! Roll again (Space).";
      for (let i = 0; i < s.tiles.length; i += 1) {
        const t = s.tiles[i];
        if (t && canBuild(s, this.humanSeat, i) && (p.cash - (t.hc ?? 0) > 100)) {
          return `You can build on ${t.name ?? "a street"} for $${t.hc ?? 0} \u2014 open its deed.`;
        }
      }
      return "Roll the dice (Space).";
    }
    return "Wait for the turn to resolve\u2026";
  }

  /* -------------------------------- internals ------------------------------ */

  private startOptions() {
    const level = this.level;
    return {
      seed: level.seed,
      difficulty: level.difficulty,
      seatActor: [0, 2, 2],
      names: ["You", "Rex AI", "Nova AI"],
      levelNum: this.levelIndex,
      levelName: level.name,
      levelNote: level.note,
      objective: level.objective,
      turnLimit: level.turnLimit,
      potStart: level.potStart,
      startCash: level.startCash,
      aiCash: level.aiCash,
    };
  }

  private setup(index: number, persist = true): void {
    this.levelIndex = Math.max(1, Math.floor(index));
    this.level = levelConfig(this.levelIndex);
    this.cheated = false;
    this.practice = false;
    this.resultSent = false;
    if (persist) {
      this.progress.selected = this.levelIndex;
      saveProgress(this.progress);
    }
  }

  private afterChange(): void {
    if (this.online) {
      this.online.publish(this.state);
      this.events.onHud?.();
      return;
    }
    if (this.state.phase === "over" && !this.resultSent) {
      this.resultSent = true;
      const result = this.finish();
      this.events.onHud?.();
      this.events.onResult?.(result);
      return;
    }
    this.events.onHud?.();
  }

  private finish(): MonopolyResult {
    const s = this.state;
    const won = s.campaignResult === "win";
    const worth = netWorth(s, 0);
    let best = false;
    if (won && !this.practice) {
      this.progress.unlocked = Math.max(this.progress.unlocked, this.levelIndex + 1);
      this.progress.completed = Math.max(this.progress.completed, this.levelIndex);
      if (!this.cheated) {
        const key = String(this.levelIndex);
        const previous = this.progress.bestByLevel[key] ?? 0;
        if (worth > previous) {
          this.progress.bestByLevel[key] = Math.floor(worth);
          best = true;
        }
      }
      saveProgress(this.progress);
    }
    const mine = s.tiles.filter((t) => t.owner === 0);
    return {
      level: this.levelIndex,
      name: this.level.name,
      won,
      reason: s.reason || (won ? "You win!" : "Game over."),
      netWorth: worth,
      properties: mine.length,
      houses: mine.reduce((a, t) => a + (t.level < 5 ? t.level : 0), 0),
      hotels: mine.filter((t) => t.level === 5).length,
      best,
      cheated: this.cheated,
      endless: this.levelIndex > CAMPAIGN_LEVELS,
      campaignComplete: won && !this.cheated && this.levelIndex === CAMPAIGN_LEVELS,
    };
  }
}

function freshProgress(): Progress {
  return { schema: SCHEMA, unlocked: 1, completed: 0, selected: 1, bestByLevel: {} };
}

function clampLevel(value: number, max: number): number {
  const n = Math.max(1, Math.floor(Number(value) || 1));
  return Math.min(n, Math.max(1, max));
}

function loadProgress(): Progress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<Progress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    const unlocked = Math.max(1, Math.floor(Number(raw.unlocked) || 1));
    const bestByLevel: Record<string, number> = {};
    for (const [key, value] of Object.entries(raw.bestByLevel ?? {})) {
      const score = Math.floor(Number(value) || 0);
      if (score > 0) bestByLevel[key] = score;
    }
    return {
      schema: SCHEMA,
      unlocked,
      completed: Math.max(0, Math.min(Math.floor(Number(raw.completed) || 0), unlocked - 1)),
      selected: clampLevel(Number(raw.selected) || 1, unlocked),
      bestByLevel,
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: Progress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

/** Re-exported so the scene can type its dialogs without importing logic twice. */
export type { MonopolyState };
