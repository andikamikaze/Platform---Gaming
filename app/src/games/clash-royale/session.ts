/*
 * Clash Royale play session: campaign progress, match lifecycle, card
 * selection and cheats. Rules/simulation/bot AI live in logic.ts; the scene
 * renders this state and forwards input.
 *
 * Progress uses the gamespace.v2 namespace; the legacy clashRoyaleCampaign_v1
 * and clashRoyaleBest keys are intentionally ignored (the migration resets
 * progress).
 */
import {
  CARDS,
  H,
  MAX_ELIXIR,
  TICK,
  W,
  clamp,
  damageTower,
  deployCard,
  enforceObjective,
  newMatch,
  step,
  type ClashLevel,
  type MatchState,
  type RandomFn,
} from "./logic";
import { CAMPAIGN_LEVELS, levelConfig } from "./levels";

const STORAGE_KEY = "gamespace.v2.clash-royale";
const SCHEMA = 1;
const MAX_LEVEL = CAMPAIGN_LEVELS + 9999;

export interface ClashProgress {
  schema: number;
  /** Current campaign level (resumes at the next unplayed level after a win). */
  level: number;
  /** Best level reached. */
  bestLevel: number;
  trophies: number;
  wins: number;
  losses: number;
}

export interface ClashMatchResult {
  level: number;
  name: string;
  won: boolean;
  draw: boolean;
  crowns: [number, number];
  reward: number;
  trophies: number;
  best: boolean;
  campaignComplete: boolean;
  endless: boolean;
}

export interface ClashSessionEvents {
  onHud?: () => void;
  onMatchEnd?: (result: ClashMatchResult) => void;
}

export interface ClashSessionDeps {
  random?: RandomFn;
}

function clampLevel(value: number): number {
  const n = Math.floor(Number(value) || 1);
  return Math.min(MAX_LEVEL, Math.max(1, n));
}

function freshProgress(): ClashProgress {
  return { schema: SCHEMA, level: 1, bestLevel: 1, trophies: 0, wins: 0, losses: 0 };
}

function loadProgress(): ClashProgress {
  try {
    const raw = JSON.parse(
      globalThis.localStorage?.getItem(STORAGE_KEY) ?? "null",
    ) as Partial<ClashProgress> | null;
    if (!raw || raw.schema !== SCHEMA) return freshProgress();
    return {
      schema: SCHEMA,
      level: clampLevel(Number(raw.level) || 1),
      bestLevel: clampLevel(Number(raw.bestLevel) || 1),
      trophies: Math.max(0, Math.floor(Number(raw.trophies) || 0)),
      wins: Math.max(0, Math.floor(Number(raw.wins) || 0)),
      losses: Math.max(0, Math.floor(Number(raw.losses) || 0)),
    };
  } catch {
    return freshProgress();
  }
}

function saveProgress(progress: ClashProgress): void {
  try {
    globalThis.localStorage?.setItem(STORAGE_KEY, JSON.stringify(progress));
  } catch {
    /* storage blocked: progress stays in memory for this session */
  }
}

export class ClashSession {
  levelIndex: number;
  level: ClashLevel;
  state: MatchState;
  hintOn = false;

  private progress: ClashProgress;
  private readonly events: ClashSessionEvents;
  private readonly random: RandomFn;
  private accumulator = 0;
  private tallied = false;

  constructor(events: ClashSessionEvents = {}, deps: ClashSessionDeps = {}) {
    this.events = events;
    this.random = deps.random ?? Math.random;
    this.progress = loadProgress();
    this.levelIndex = this.progress.level;
    this.level = levelConfig(this.levelIndex);
    // No events are emitted here: the scene's session field is not assigned yet.
    this.state = this.createState();
  }

  /* ------------------------------- getters ------------------------------- */

  get bestLevel(): number {
    return this.progress.bestLevel;
  }

  get trophies(): number {
    return this.progress.trophies;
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

  /* ------------------------------ campaign ------------------------------- */

  /** Loads a level and starts a fresh match. Emits nothing. */
  load(index: number): void {
    this.levelIndex = clampLevel(index);
    this.level = levelConfig(this.levelIndex);
    this.state = this.createState();
    this.accumulator = 0;
    this.tallied = false;
  }

  restart(): void {
    this.load(this.levelIndex);
    this.events.onHud?.();
  }

  next(): void {
    this.load(this.levelIndex + 1);
    this.events.onHud?.();
  }

  goTo(index: number): boolean {
    if (index < 1 || index > MAX_LEVEL) return false;
    this.load(index);
    this.events.onHud?.();
    return true;
  }

  private createState(): MatchState {
    return newMatch(this.levelIndex, this.level, this.random);
  }

  private commitResult(): void {
    const state = this.state;
    enforceObjective(state);
    const won = state.winner === "player";
    const draw = state.winner === "draw";
    const reward = Math.max(0, Math.floor(this.level.reward || 0));
    const previousBest = this.progress.bestLevel;
    if (won) {
      this.progress.trophies += reward;
      this.progress.bestLevel = Math.max(this.progress.bestLevel, this.levelIndex + 1);
      this.progress.level = Math.max(this.progress.level, this.levelIndex + 1);
      this.progress.wins += 1;
    } else if (!draw) {
      this.progress.trophies = Math.max(0, this.progress.trophies - 5);
      this.progress.losses += 1;
    }
    saveProgress(this.progress);
    this.events.onHud?.();
    this.events.onMatchEnd?.({
      level: this.levelIndex,
      name: this.level.name,
      won,
      draw,
      crowns: [state.crowns.player, state.crowns.enemy],
      reward,
      trophies: this.progress.trophies,
      best: won && this.progress.bestLevel > previousBest,
      campaignComplete: won && this.levelIndex === CAMPAIGN_LEVELS,
      endless: this.endless,
    });
  }

  /* -------------------------------- input -------------------------------- */

  /** Advances the fixed-step simulation. Emits onMatchEnd once when done. */
  advance(dtReal: number): void {
    if (this.tallied) return;
    const dt = clamp(dtReal, 0, 0.1);
    if (dt <= 0) return;
    this.accumulator += dt;
    let steps = 0;
    while (this.accumulator >= TICK && steps < 8) {
      step(this.state, TICK);
      this.accumulator -= TICK;
      steps += 1;
    }
    if (steps >= 8) this.accumulator = 0;
    if (this.state.phase === "over") {
      this.tallied = true;
      this.commitResult();
    }
  }

  select(index: number | null): void {
    if (index === null) {
      this.state.selected = null;
      return;
    }
    const next = Math.floor(index);
    this.state.selected = next >= 0 && next < this.state.hand.length ? next : null;
  }

  /** Plays the selected hand card at a world position. */
  deployAt(x: number, y: number): boolean {
    const index = this.state.selected;
    if (index === null) return false;
    const cardId = this.state.hand[index];
    if (!cardId) return false;
    const ok = deployCard(this.state, "player", cardId, x, y);
    if (ok) this.state.selected = null;
    return ok;
  }

  toggleHint(): boolean {
    this.hintOn = !this.hintOn;
    return this.hintOn;
  }

  /* -------------------------------- cheats ------------------------------- */

  toggleFreeze(): boolean {
    this.state.frozen = !this.state.frozen;
    return this.state.frozen;
  }

  cheatElixir(): void {
    this.state.elixir = MAX_ELIXIR;
  }

  cheatSpawn(): void {
    const cost = CARDS.knight?.cost ?? 3;
    if (this.state.elixir < cost) this.state.elixir = cost;
    deployCard(this.state, "player", "knight", W * 0.5, H - 260);
  }

  cheatTowerDamage(): void {
    const towers = this.state.towers;
    const target =
      towers.find((tower) => tower.side === "enemy" && !tower.dead && tower.kind === "princess") ??
      towers.find((tower) => tower.side === "enemy" && !tower.dead);
    if (target) damageTower(this.state, target, 500);
  }

  cheatWin(): void {
    const king = this.state.towers.find((tower) => tower.side === "enemy" && tower.kind === "king");
    if (king && !king.dead) damageTower(this.state, king, 99999);
  }
}
